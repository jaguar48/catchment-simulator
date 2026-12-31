// Reads tools/calibrate/calibration.json and writes src/config/targets.js.
// Rules: the reference run is whichever budgeted strategy moved the level
// furthest while keeping the community on side; every target sits halfway
// between doing nothing and that run, so idling fails it and the run passes
// it; and every target must have been reached by a simulated run.
import { readFileSync, writeFileSync } from 'node:fs';
import { ALL_LEVELS as LEVEL_ORDER, BIOMES } from '../../src/config/biomes.js';

const rows = JSON.parse(readFileSync('tools/calibrate/calibration.json', 'utf8'));
const by = {};
for (const r of rows) if (!r.error) (by[r.id] ||= {})[r.mode] = r;

const gain = (n, f, k, w = 1) => Math.max(0, (f[k] ?? 0) - (n[k] ?? 0)) * w;
const score = (n, f) => gain(n, f, 'nativeCover') + gain(n, f, 'perennial') + gain(n, f, 'canopy', 2)
  + gain(n, f, 'bio') + gain(n, f, 'consent', 0.3) + Math.max(0, (n.invasive ?? 0) - (f.invasive ?? 0))
  - Math.max(0, (f.invasive ?? 0) - (n.invasive ?? 0)) * 0.5
  + Math.min(0.4, gain(n, f, 'matureTrees') / Math.max(n.matureTrees ?? 0, 25) / 10);

const CAND = [
  { stat: 'nativeCover', dir: 'up', scale: 1, min: 0.03 },
  { stat: 'perennial', dir: 'up', scale: 1, min: 0.02 },
  { stat: 'canopy', dir: 'up', scale: 0.5, min: 0.04 },
  { stat: 'matureTrees', dir: 'up', rel: true, min: 0.12 },
  { stat: 'shadeTolerant', dir: 'up', rel: true, min: 0.12 },
  { stat: 'crust', dir: 'down', scale: 1, min: 0.04 },
  { stat: 'invasive', dir: 'down', scale: 1, min: 0.03 },
  { stat: 'bio', dir: 'up', scale: 1, min: 0.05 },
  { stat: 'soil', dir: 'up', scale: 1, min: 0.03 },
  { stat: 'perennialExtent', dir: 'up', scale: 1, min: 0.03, newOnly: true },
  { stat: 'permafrostT', dir: 'down', scale: 2, min: 0.08 },
  { stat: 'activeLayer', dir: 'down', scale: 0.2, min: 0.05 },
  { stat: 'hostTrees', dir: 'up', rel: true, min: 0.12 },
  { stat: 'toxicity', dir: 'down', scale: 1, min: 0.03 },
  { stat: 'rewetShare', dir: 'up', scale: 1, min: 0.05 },
  { stat: 'steppeGrass', dir: 'up', scale: 1, min: 0.03 },
];
// The three original levels keep exactly the measures they were calibrated on
const ORIGINAL = new Set(['sahel', 'delta', 'rainforest']);
const round = (v, stat) => ['matureTrees', 'shadeTolerant', 'hostTrees'].includes(stat) ? Math.max(1, Math.round(v))
  : stat === 'loss' ? +v.toFixed(1) : stat === 'permafrostT' ? +v.toFixed(2) : +v.toFixed(3);

const out = {}, strategy = {}, report = [];
// levels with no calibration rows keep whatever targets they already had
const prev = await import('../../src/config/targets.js').catch(() => ({ TARGETS: {}, STRATEGY: {} }));
for (const id of LEVEL_ORDER) {
  const b = by[id];
  if (!b?.none) {
    if (prev.TARGETS?.[id]) { out[id] = prev.TARGETS[id]; strategy[id] = prev.STRATEGY?.[id]; report.push(`${id}: kept previous targets`); }
    else report.push(`${id}: no data`);
    continue;
  }
  // A level may name the strategy that is its lesson and the measures that
  // tell it (biome.calibrate). Without that the generic score picks, which
  // on a peatland rewarded planting birch over blocking ditches.
  const hint = BIOMES[id]?.calibrate || {};
  let cands = ['full', 'wide', 'control'].filter(m => b[m]);
  if (hint.mode && b[hint.mode]) cands = [hint.mode];
  const holds = cands.filter(m => (b[m].end.consent ?? 0) >= 0.3);
  if (holds.length) cands = holds;
  cands.sort((x, y) => score(b.none.end, b[y].end) - score(b.none.end, b[x].end));
  strategy[id] = cands[0];
  const n = b.none.end, f = b[cands[0]].end, st = b.none.start;

  const scored = [];
  for (const c0 of CAND) {
    if (c0.newOnly && ORIGINAL.has(id)) continue;
    if (hint.stats && !hint.stats.includes(c0.stat)) continue;
    const c = hint.stats ? { ...c0, min: c0.min * 0.5 } : c0;
    if (n[c.stat] === undefined) continue;
    const a = n[c.stat] ?? 0, v = f[c.stat] ?? 0;
    const g = c.dir === 'up' ? v - a : a - v;
    if (c.rel && g < 8) continue;
    // the invader is the story wherever there is one, so it is preferred over
    // an equally separated generic measure
    const sep = (c.rel ? Math.min(1, g / Math.max(a, 20) / 4) : g / c.scale) * (c.stat === 'invasive' ? 1.6 : 1);
    if (sep < c.min) continue;
    const target = c.dir === 'up' ? a + g * 0.5 : a - g * 0.5;
    scored.push({ stat: c.stat, sep, target: round(target, c.stat), none: round(a, c.stat), full: round(v, c.stat) });
  }
  scored.sort((x, y) => hint.stats
    ? hint.stats.indexOf(x.stat) - hint.stats.indexOf(y.stat) : y.sep - x.sep);
  const picked = scored.slice(0, 3);
  const ln = n.loss ?? 0, lf = f.loss ?? ln;
  if ((!hint.stats || hint.stats.includes('loss')) && ln > 2 && ln - lf > Math.max(0.6, ln * 0.12)) picked.push({ stat: 'loss', target: round((ln + lf) / 2, 'loss'), none: round(ln, 'loss'), full: round(lf, 'loss') });
  const cT = Math.min(0.55, (f.consent ?? 0) * 0.8);
  // consent is only a measure where something the player does can lose it
  const socialStake = Math.min(n.consent ?? 1, f.consent ?? 1) < 0.9;
  if (cT >= 0.15 && (ORIGINAL.has(id) || socialStake)) picked.push({ stat: 'consent', target: +cT.toFixed(2), none: n.consent, full: f.consent });

  const down = ['crust', 'invasive', 'loss', 'permafrostT', 'activeLayer', 'toxicity'];
  const pass = (e, o) => down.includes(o.stat) ? (e[o.stat] ?? 0) <= o.target : (e[o.stat] ?? 0) >= o.target;
  // Soil loss is a smoothed rate that starts from zero, so the arrival
  // snapshot cannot say whether it is already met; it is always a "cut".
  for (const o of picked) o.hold = st && o.stat !== 'loss' ? pass(st, o) : false;
  out[id] = picked;
  const okFull = picked.every(o => pass(f, o)), okNone = picked.every(o => pass(n, o));
  report.push(`${id.padEnd(11)} ${cands[0].padEnd(8)} ${okFull ? 'winnable' : 'UNWINNABLE'} ${okNone ? 'FREE-WIN' : 'idle-fails'}  ` +
    picked.map(o => `${o.hold ? 'keep ' : ''}${o.stat}→${o.target}`).join('  '));
}

writeFileSync('src/config/targets.js', `// GENERATED by \`npm run calibrate\` (tools/calibrate) on ${new Date().toISOString().slice(0, 10)}.
// Each level simulated for its funding period with no intervention and under
// three budgeted strategies; targets sit halfway between doing nothing and the
// reference strategy. Do not edit by hand — re-run after changing the model.

export const STRATEGY = ${JSON.stringify(strategy, null, 2)};

export const TARGETS = ${JSON.stringify(out, null, 2)};
`);
console.log(report.join('\n'));
