import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChannelNetwork } from '../src/sim/channels.js';
import { testWorld, fieldMean } from './helpers.js';
import { traceRidge, cutHaulRoad, findRidgeStart } from '../src/sim/roads.js';

test('a channel network actually branches', () => {
  const net = new ChannelNetwork({ width: 40, depth: 5, branches: 10 }, 800, 3);
  assert.ok(net.segments.length > 60, `only ${net.segments.length} segments`);
  const widths = new Set(net.segments.map(s => Math.round(s.w)));
  assert.ok(widths.size > 4, 'tributaries should be narrower than the trunk');
});

test('carving is deepest on the centreline and zero far away', () => {
  const net = new ChannelNetwork({ width: 40, depth: 6, branches: 4 }, 800, 3);
  const seg = net.segments[10];
  const cx = (seg.x1 + seg.x2) / 2, cz = (seg.z1 + seg.z2) / 2;
  const onLine = net.carve(cx, cz, 6);
  const offLine = net.carve(cx, cz + seg.w * 1.4, 6);
  const distant = net.carve(cx, cz + seg.w * 8, 6);
  assert.ok(onLine < offLine, 'centreline must be lower than the bank');
  assert.equal(distant, 0, 'no incision away from the channel');
});

test('terrain relief matches the biome specification', () => {
  const { fields, biome } = testWorld('sahel', 48);
  const hs = Array.from(fields.h);
  const relief = Math.max(...hs) - Math.min(...hs);
  // dunes, plateaux and channel incision add to the base relief but should
  // stay in the same order of magnitude: this is a plain, not a mountain range
  assert.ok(relief < biome.terrain.relief * 6,
    `relief ${relief.toFixed(1)} m too large for a Sahelian plain`);
  assert.ok(relief > biome.terrain.relief * 0.5, `relief ${relief.toFixed(1)} m too flat`);
});

test('the delta is flatter than the rainforest by an order of magnitude', () => {
  const delta = testWorld('delta', 40).fields;
  const forest = testWorld('rainforest', 40).fields;
  const spread = f => Math.max(...f.h) - Math.min(...f.h);
  assert.ok(spread(forest) > spread(delta) * 3,
    `delta ${spread(delta).toFixed(1)} m vs forest ${spread(forest).toFixed(1)} m`);
});

test('erosion concentrates drainage rather than spreading it evenly', () => {
  const { fields } = testWorld('rainforest', 48, { droplets: 20000 });
  const acc = Array.from(fields.acc).sort((a, b) => b - a);
  const top1pct = acc.slice(0, Math.ceil(acc.length * 0.01));
  const share = top1pct.reduce((a, b) => a + b, 0) / acc.reduce((a, b) => a + b, 0);
  // in a real catchment a small fraction of cells carries most of the flow
  assert.ok(share > 0.15, `top 1% of cells carry only ${(share * 100).toFixed(1)}% of flow`);
});

test('erosion leaves sediment where it took material', () => {
  const { fields } = testWorld('rainforest', 48, { droplets: 20000 });
  assert.ok(fieldMean(fields.deposit) > 0, 'no deposition recorded');
  assert.ok(Array.from(fields.deposit).every(v => v >= 0), 'negative deposition');
});

test('salinity is built for the delta and falls away from the creeks', () => {
  const { fields } = testWorld('delta', 48);
  const salt = Array.from(fields.salt);
  assert.ok(Math.max(...salt) > Math.min(...salt) + 0.1, 'no salinity gradient');
  // cells nearest a creek should average saltier than the landward mean
  let nearSum = 0, nearN = 0, farSum = 0, farN = 0;
  for (let r = 0; r < fields.N; r++) for (let c = 0; c < fields.N; c++) {
    const i = fields.idx(c, r);
    const d = fields.gen.channelDistance(fields.worldX(c), fields.worldZ(r));
    if (d < 60) { nearSum += fields.salt[i]; nearN++; } else { farSum += fields.salt[i]; farN++; }
  }
  assert.ok(nearN > 0 && farN > 0);
  assert.ok(nearSum / nearN > farSum / farN, 'creek margins must be saltier');
});

test('the ridge road follows the crest rather than cutting across slopes', () => {
  // Measured across many maps and asserted on the MEDIAN, not the mean.
  // Roughly one generated rainforest map in six has no continuous spine for a
  // road to follow, and on those the tracer legitimately scores badly (as low
  // as 0.33). The median is robust to those maps while still failing if the
  // tracer itself regresses.
  //
  // Replicate count matters here. At 9 maps the median's own sampling spread
  // still put roughly 1 trial in 24 exactly on the 0.6 threshold, which is why
  // this test flaked. Measured over 24 trials at 17 maps, the lowest median
  // observed was 0.700 against a typical 0.83, so the threshold now sits well
  // clear of the tail. A tracer ignoring terrain would score near 0.5, so the
  // test still discriminates.
  const shares = [];
  for (let rep = 0; rep < 17; rep++) {
    const { fields } = testWorld('rainforest', 64, { size: 700, droplets: 20000 });
    const start = findRidgeStart(fields);
    const path = traceRidge(fields, start.x, start.z, 60);
    assert.ok(path.length > 25, `road gave up after ${path.length} steps`);

    let onCrest = 0;
    for (let k = 1; k < path.length; k++) {
      const p = path[k], q = path[k - 1];
      const ang = Math.atan2(p.z - q.z, p.x - q.x);
      const off = 14;
      const here = fields.groundY(p.x, p.z);
      const left = fields.groundY(p.x - Math.sin(ang) * off, p.z + Math.cos(ang) * off);
      const right = fields.groundY(p.x + Math.sin(ang) * off, p.z - Math.cos(ang) * off);
      if (here >= (left + right) / 2) onCrest++;
    }
    shares.push(onCrest / (path.length - 1));
  }
  shares.sort((a, b) => a - b);
  const median = shares[Math.floor(shares.length / 2)];
  assert.ok(median > 0.6,
    `road stayed on crest on only ${(median * 100).toFixed(0)}% of steps ` +
    `on the median of ${shares.length} maps`);
});

test('cutting the road strips the surface and leaves bare compacted ground', () => {
  const { fields, plants } = testWorld('rainforest', 64, { size: 700, droplets: 20000 });
  for (const s of plants.herbs) plants.cover.get(s.id).fill(0.4);
  plants.recomputeTotals();
  const before = fieldMean(plants.total);
  const path = traceRidge(fields, findRidgeStart(fields).x, findRidgeStart(fields).z, 50);
  const cells = cutHaulRoad(fields, plants, path, 5);
  assert.ok(cells > 40, `road affected only ${cells} cells`);
  assert.ok(fieldMean(plants.total) < before, 'the road did not clear any vegetation');
  const i = fields.idx(Math.round(fields.colAt(path[10].x)), Math.round(fields.rowAt(path[10].z)));
  assert.ok(plants.crust[i] > 0.7, 'road surface was not compacted');
  assert.ok(fields.soil[i] < 0.1, 'road surface still has topsoil on it');
});
