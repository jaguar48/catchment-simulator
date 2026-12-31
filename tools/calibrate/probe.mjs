// One level, one strategy, run for the level's full funding period with no
// renderer. Prints one JSON line. Run all of them with tools/calibrate/run.mjs.
//
// Strategies are a player on the real in-game budget — same starting pools,
// same yearly income rule, same per-hectare costs — so a target set from what
// they reach is a target a player can hit.
//   none     nothing at all: the counterfactual
//   full     earthworks, fence, seed, plant on a few blocks; agreement yearly
//   wide     no earthworks or fences; rip/clear and seed over a wider area
//   control  goes after the invader: worst-invaded blocks first, every year
import { BIOMES } from '../../src/config/biomes.js';
import { SPECIES_SETS } from '../../src/config/species.js';
import { resolveSite } from '../../src/config/resolveSite.js';
import { Fields } from '../../src/sim/fields.js';
import { Ecology, SEC_PER_YEAR } from '../../src/sim/ecology.js';
import { applyTreatment, scaleCost, canAfford, RESOURCES, RESOURCE_KEYS } from '../../src/game/treatments.js';

const [id, mode = 'none', gridArg] = process.argv.slice(2);
const biome = { ...BIOMES[id], scenario: process.env.SCENARIO || 'today' };
if (process.env.PSCALE) biome.pressure = { ...biome.pressure, intensity: biome.pressure.intensity * +process.env.PSCALE };
const species = biome.localSpecies || SPECIES_SETS[biome.speciesSet];
const F = new Fields(biome, +(gridArg || 192));
const eco = new Ecology(F, biome, species, resolveSite(biome.site));
const YEARS = biome.yearsAllowed;

const has = t => biome.treatments.includes(t);
const pools = { funds: biome.startFunds, water: 60, seed: 45, labour: 70 };
const R = 40, HA = Math.PI * R * R / 10000;
const poly = c => Array.from({ length: 14 }, (_, i) => {
  const th = i / 14 * Math.PI * 2; return { x: c.x + Math.cos(th) * R, z: c.z + Math.sin(th) * R };
});
const patches = [];
{
  const lim = F.SIZE * 0.42;
  for (let x = -lim; x <= lim; x += R * 1.9) for (let z = -lim; z <= lim; z += R * 1.9) patches.push({ x, z });
  patches.sort((p, q) => (p.x * p.x + p.z * p.z) - (q.x * q.x + q.z * q.z));
}
const WIDE = mode === 'wide', CONTROL = mode === 'control';
const plantTool = has('propagule') ? 'propagule' : 'plant';
const PREP = (CONTROL ? ['clear', 'weed', 'protect'] : WIDE ? ['rip', 'clear', 'weed', 'lime', 'rewet', 'protect']
  : ['rip', 'clear', 'weed', 'bund', 'channel', 'lime', 'rewet', 'protect']).filter(has);
const ESTAB = (CONTROL ? ['seed', plantTool, 'fmnr'] : WIDE ? ['seed', 'fmnr', 'herd']
  : ['fence', 'seed', plantTool, 'fmnr', 'herd']).filter(has);
const hostIds = new Set(species.filter(s => s.pestHost).map(s => s.id));
function hostsAt(c) {
  let n = 0;
  for (const t of eco.plants.trees) if (hostIds.has(t.sp.id) && (t.x - c.x) ** 2 + (t.z - c.z) ** 2 < R * R) n++;
  return n;
}
const invIds = species.filter(s => s.invasive).map(s => s.id);
function invasiveAt(c) {
  let inv = 0, n = 0;
  for (let dz = -R; dz <= R; dz += F.CELL * 2) for (let dx = -R; dx <= R; dx += F.CELL * 2) {
    if (dx * dx + dz * dz > R * R) continue;
    const i = F.idx(Math.round(F.colAt(c.x + dx)), Math.round(F.rowAt(c.z + dz)));
    for (const k of invIds) inv += eco.plants.cover.get(k)?.[i] || 0;
    n++;
  }
  return n ? inv / n : 0;
}
let next = 0, lastCover = null;
function playYear() {
  const s = eco.stats;
  if (has('agree')) {
    const c = scaleCost('agree', 1);
    if (canAfford(c, pools)) {
      for (const k of RESOURCE_KEYS) pools[k] -= c[k] || 0;
      const credible = lastCover == null || s.cover > lastCover - 0.005 ? 1 : 0.22;
      eco.pressure.negotiate(credible);
      eco.grazing.consent = Math.min(1, eco.grazing.consent + (1 - eco.grazing.consent) * 0.15 * credible);
    }
  }
  lastCover = s.cover;
  if (WIDE && next >= Math.min(patches.length, 60)) next = 0;
  if (CONTROL) {
    if (hostIds.size) patches.sort((p, q) => hostsAt(q) - hostsAt(p));
    else patches.sort((p, q) => invasiveAt(q) - invasiveAt(p));
    next = 0;
  }
  let guard = 0;
  while (next < patches.length && guard++ < 40) {
    const tools = [...PREP, ...ESTAB.filter(t => t !== 'fence' || (s.fencedShare ?? 0) < 0.1)];
    const total = {};
    for (const t of tools) { const c = scaleCost(t, HA); for (const k in c) total[k] = (total[k] || 0) + c[k]; }
    if (!canAfford(total, pools)) break;
    const pts = poly(patches[next++]);
    for (const t of tools) {
      const c = scaleCost(t, HA);
      for (const k of RESOURCE_KEYS) pools[k] -= c[k] || 0;
      try { const r = applyTreatment(t, pts, F, eco, species); if (r.reshaped) eco.hydro.reorder(); } catch {}
    }
  }
}
// the game's own yearly income: a consent-weighted payment, and seed, water and
// labour replenished up to a ceiling (see yearTick in main.js; survey claims
// are not modelled, so this is if anything slightly short of what a player gets)
function income() {
  pools.funds += Math.round(110 + eco.stats.consent * 220);
  for (const k of RESOURCE_KEYS) {
    if (k === 'funds') continue;
    pools[k] = Math.min(pools[k] + RESOURCES[k].regen, RESOURCES[k].regen * 2.2);
  }
}

eco.step(0.2, 0.2);
const start = snap(eco.stats);
let t = 0.2; const dt = 0.3;
for (let y = 0; y < YEARS; y++) {
  if (mode !== 'none') playYear();
  for (let k = 0; k < SEC_PER_YEAR / dt; k++) {
    t += dt; eco.step(dt, t);
    if (eco.terrainDirty && k % 20 === 0) { F.computeFlow(); eco.hydro.reorder(); eco.terrainDirty = false; }
  }
  income();
}
function snap(s) {
  const r = v => +(+v || 0).toFixed(3);
  return { cover: r(s.cover), nativeCover: r(s.nativeCover), perennial: r(s.perennial), crust: r(s.crust),
    canopy: r(s.canopy), matureTrees: s.matureTrees | 0, loss: +(+s.loss || 0).toFixed(2),
    consent: r(s.consent), bio: r(s.bio), invasive: r(s.invasive), shadeTolerant: s.shadeTolerant | 0,
    soil: r(s.soil), yearsSinceFire: +(+s.yearsSinceFire || 0).toFixed(1), state: s.state,
    perennialExtent: r(s.perennialExtent),
    ...(s.permafrostT !== undefined ? { steppeGrass: r(s.steppeGrass) } : {}),
    ...(s.permafrostT !== undefined ? { permafrostT: +s.permafrostT.toFixed(2), activeLayer: r(s.activeLayer) } : {}),
    ...(s.hostTrees !== undefined ? { hostTrees: s.hostTrees | 0, pest: r(s.pest) } : {}),
    ...(s.toxicity !== undefined ? { toxicity: r(s.toxicity) } : {}),
    ...(s.rewetShare !== undefined ? { rewetShare: r(s.rewetShare), herdShare: r(s.herdShare) } : {}) };
}
process.stdout.write(JSON.stringify({ id, mode, years: YEARS, start, end: snap(eco.stats) }) + '\n');
