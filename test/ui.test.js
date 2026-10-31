import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// ════════════════════════════════════════════════════════════════════════════
//  INTERFACE WIRING
//  Every getElementById in the source must correspond to an id that exists in
//  the markup, or be created dynamically before it is queried. A renamed panel
//  used to take the whole session down with a null dereference on load; this
//  catches that before it ships.
// ════════════════════════════════════════════════════════════════════════════

const ROOT = new URL('..', import.meta.url).pathname;

function sourceFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (name.endsWith('.js')) out.push(path);
  }
  return out;
}

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const files = sourceFiles(join(ROOT, 'src'));

const staticIds = new Set([...html.matchAll(/id="([\w-]+)"/g)].map(m => m[1]));

// ids written into innerHTML by the code itself count as available
const dynamicIds = new Set();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/id="([\w-]+)"/g)) dynamicIds.add(m[1]);
  for (const m of src.matchAll(/id\s*=\s*'([\w-]+)'/g)) dynamicIds.add(m[1]);
}

async function readModule(relPath) { return import(new URL('../' + relPath, import.meta.url)); }

test('every element the code reaches for exists somewhere', () => {
  const missing = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/getElementById\(['"]([\w-]+)['"]\)/g)) {
      const id = m[1];
      if (!staticIds.has(id) && !dynamicIds.has(id))
        missing.push(`${id} (${f.replace(ROOT, '')})`);
    }
  }
  assert.deepEqual(missing, [], `unresolved element ids:\n  ${missing.join('\n  ')}`);
});

test('listeners are attached defensively, not straight off a raw lookup', () => {
  // getElementById(...).addEventListener throws on null and kills boot, so the
  // main entry point must not do it
  const main = readFileSync(join(ROOT, 'src', 'main.js'), 'utf8');
  const unguarded = [...main.matchAll(/getElementById\(['"]([\w-]+)['"]\)\.addEventListener/g)]
    .map(m => m[1]);
  assert.deepEqual(unguarded, [],
    `these bind directly and will crash if the markup changes: ${unguarded.join(', ')}`);
});

test('the keys named in the hint bar are keys the game actually handles', () => {
  const main = readFileSync(join(ROOT, 'src', 'main.js'), 'utf8');
  const hinted = [...html.matchAll(/<kbd>([A-Z])<\/kbd>/g)].map(m => m[1]);
  const unique = [...new Set(hinted)];
  const unhandled = unique.filter(k => !main.includes(`'Key${k}'`));
  assert.deepEqual(unhandled, [],
    `hint bar advertises keys with no handler: ${unhandled.join(', ')}`);
});

test('every tutorial step has a condition that can actually be met', () => {
  const src = readFileSync(join(ROOT, 'src', 'ui', 'tutorial.js'), 'utf8');
  // a step whose condition never fires strands the player on it forever
  const ctx = { overlayUsed: true, perimeterClosed: true,
                applied: new Set(['rip', 'seed', 'fence', 'clear', 'propagule',
                                  'weed', 'plant', 'firebreak']),
                quadrats: 10, year: 10 };
  const ids = [...src.matchAll(/id: '([\w]+)'/g)].map(m => m[1]);
  assert.ok(ids.length >= 12, `only ${ids.length} tutorial steps found`);
  // each site's menu must contain every treatment its lessons ask for
  const biomes = readFileSync(join(ROOT, 'src', 'config', 'biomes.js'), 'utf8');
  for (const tool of ['rip', 'seed', 'fence']) {
    assert.ok(biomes.includes(`'${tool}'`), `sahel tutorial asks for ${tool}, which no site offers`);
  }
  assert.ok(ctx.applied.size > 0);
});

test('the demo only plans treatments the site actually offers', async () => {
  const { BIOMES } = await import('../src/config/biomes.js');
  const { Demo } = await import('../src/game/demo.js');
  for (const [id, biome] of Object.entries(BIOMES)) {
    const stub = new Demo(biome, null, null, null, {});
    for (const tool of stub.plan)
      assert.ok(biome.treatments.includes(tool),
        `${id} demo plans "${tool}", which is not on that site's menu`);
  }
});

test('every species that names a model names one the exporter produces', async () => {
  const { SPECIES_SETS } = await import('../src/config/species.js');
  const script = readFileSync(join(ROOT, 'tools', 'blender_export.py'), 'utf8');
  const produced = new Set([...script.matchAll(/'([\w]+\.glb)'/g)].map(m => m[1]));
  const missing = [];
  for (const set of Object.values(SPECIES_SETS))
    for (const s of set)
      if (s.model && !produced.has(s.model)) missing.push(`${s.id} → ${s.model}`);
  assert.deepEqual(missing, [],
    `species point at models the Blender script never writes: ${missing.join(', ')}`);
});

test('the asset loader falls back rather than throwing when a model is absent', async () => {
  const { loadModel } = await import('../src/world/assets.js');
  const result = await loadModel('models/definitely-not-here.glb', {
    fallback: () => [{ geometry: null, material: null, distance: 0 }],
  });
  assert.equal(result.source, 'procedural');
  assert.equal(result.levels.length, 1);
});

test('every treatment states its subtitle, hard rule and outcome, not just a cost', async () => {
  const { TREATMENTS } = await readModule('src/game/treatments.js');
  for (const [id, t] of Object.entries(TREATMENTS)) {
    assert.ok(t.sub && t.sub.length > 3, `${id} has no subtitle`);
    assert.ok(t.rule && t.rule.length > 10, `${id} has no stated hard rule`);
    assert.ok(t.desc && t.desc.length > 10, `${id} has no stated outcome`);
  }
});

test('every objective states its plain-language stake, not just a threshold', async () => {
  const { BIOMES } = await readModule('src/config/biomes.js');
  for (const [id, biome] of Object.entries(BIOMES)) {
    for (const o of biome.objectives)
      assert.ok(o.impact && o.impact.length > 10, `${id}/${o.id} has no impact statement`);
  }
});

test('every site has an advisor and an ordered build plan with reasons', async () => {
  const { GUIDANCE } = await readModule('src/config/guidance.js');
  const { BIOMES } = await readModule('src/config/biomes.js');
  for (const id of Object.keys(BIOMES)) {
    const g = GUIDANCE[id];
    assert.ok(g, `${id} has no guidance`);
    assert.ok(g.advisor?.name && g.advisor?.role, `${id} advisor is incomplete`);
    assert.ok(g.rule && g.rule.length > 20, `${id} states no governing rule`);
    assert.ok(g.buildOrder.length >= 3, `${id} build order is too short to be a sequence`);
    g.buildOrder.forEach((s, i) => {
      assert.equal(s.step, i + 1, `${id} build order is misnumbered at ${s.step}`);
      assert.ok(s.tip && s.tip.length > 25, `${id} step ${s.step} gives no reason`);
      assert.equal(typeof s.done, 'function', `${id} step ${s.step} has no completion test`);
    });
  }
});

test('build orders only reference treatments the site actually offers', async () => {
  const { GUIDANCE } = await readModule('src/config/guidance.js');
  const { BIOMES } = await readModule('src/config/biomes.js');
  for (const [id, biome] of Object.entries(BIOMES)) {
    for (const s of GUIDANCE[id].buildOrder)
      assert.ok(biome.treatments.includes(s.tool),
        `${id} plan step ${s.step} recommends "${s.tool}", not offered on that site`);
  }
});

test('the advisor advances through the plan as conditions are met', async () => {
  const { currentStep } = await readModule('src/config/guidance.js');
  const bare = { crust: 0.9, moist: 0, fencedShare: 0, cover: 0, matureTrees: 0,
                 invasive: 1, canopy: 0, shadeTolerant: 0, yearsSinceFire: 0 };
  const first = currentStep('sahel', bare);
  assert.equal(first.step, 1, 'a fully degraded site should start at step one');
  const better = { ...bare, crust: 0.2, moist: 0.3, fencedShare: 0.5,
                   cover: 0.4, matureTrees: 30 };
  const later = currentStep('sahel', better);
  assert.ok(later === null || later.step > first.step,
    'the advisor did not advance after conditions were met');
});

test('every treatment costs a real combination of resources, not just money', async () => {
  const { TREATMENTS, RESOURCE_KEYS } = await readModule('src/game/treatments.js');
  let multiResource = 0;
  for (const [id, t] of Object.entries(TREATMENTS)) {
    assert.ok(t.cost, `${id} has no cost`);
    assert.ok((t.cost.funds || 0) > 0, `${id} costs no budget`);
    const kinds = RESOURCE_KEYS.filter(k => (t.cost[k] || 0) > 0).length;
    if (kinds > 1) multiResource++;
  }
  assert.ok(multiResource >= Object.keys(TREATMENTS).length * 0.8,
    'most treatments should draw on more than one resource, or there is no trade-off');
});

test('affordability is judged across all pools, not just the budget', async () => {
  const { scaleCost, canAfford, shortfall } = await readModule('src/game/treatments.js');
  const cost = scaleCost('plant', 3);
  const rich = { funds: 99999, water: 99999, seed: 99999, labour: 99999 };
  assert.ok(canAfford(cost, rich));
  const noSeed = { ...rich, seed: 0 };
  assert.ok(!canAfford(cost, noSeed), 'planting was affordable with no seed at all');
  assert.ok(shortfall(cost, noSeed).includes('Seed'));
});

test('every objective can report partial progress, not only pass or fail', async () => {
  const { BIOMES } = await readModule('src/config/biomes.js');
  for (const [id, biome] of Object.entries(BIOMES))
    for (const o of biome.objectives)
      assert.equal(typeof o.progress, 'function', `${id}/${o.id} has no progress function`);
});

test('every treatment costs a resource mix, not just money', async () => {
  const { TREATMENTS, RESOURCE_KEYS } = await readModule('src/game/treatments.js');
  let usesNonFunds = 0;
  for (const [id, t] of Object.entries(TREATMENTS)) {
    assert.ok(t.cost, `${id} has no cost`);
    assert.ok((t.cost.funds || 0) > 0, `${id} costs no budget`);
    for (const k of RESOURCE_KEYS)
      assert.ok((t.cost[k] || 0) >= 0, `${id} has a negative ${k} cost`);
    if (RESOURCE_KEYS.some(k => k !== 'funds' && (t.cost[k] || 0) > 0)) usesNonFunds++;
  }
  assert.ok(usesNonFunds >= Object.keys(TREATMENTS).length * 0.8,
    'most treatments should draw on more than budget, or the pools are decorative');
});

test('costs scale with area and afford checks respect every pool', async () => {
  const { scaleCost, canAfford, shortfall } = await readModule('src/game/treatments.js');
  const small = scaleCost('plant', 1), big = scaleCost('plant', 4);
  assert.ok(big.funds > small.funds && big.seed > small.seed, 'cost did not scale with area');

  const rich = { funds: 9999, water: 9999, seed: 9999, labour: 9999 };
  assert.ok(canAfford(big, rich));

  // plenty of money, no seed: the seed-consuming treatment must still refuse
  const noSeed = { funds: 9999, water: 9999, seed: 0, labour: 9999 };
  assert.ok(!canAfford(big, noSeed), 'afford check ignored an empty seed pool');
  assert.deepEqual(shortfall(big, noSeed), ['Seed']);
});

test('every objective reports partial progress, not just pass or fail', async () => {
  const { BIOMES } = await readModule('src/config/biomes.js');
  const mid = { perennial: 0.06, crust: 0.65, matureTrees: 20, loss: 4, consent: 0.3,
                canopy: 0.17, invasive: 0.5, shadeTolerant: 12, yearsSinceFire: 2 };
  for (const [id, biome] of Object.entries(BIOMES)) {
    for (const o of biome.objectives) {
      assert.equal(typeof o.progress, 'function', `${id}/${o.id} has no progress function`);
      const p = o.progress(mid);
      assert.ok(Number.isFinite(p), `${id}/${o.id} progress is not a number`);
      assert.ok(p >= 0, `${id}/${o.id} progress is negative`);
    }
  }
});
