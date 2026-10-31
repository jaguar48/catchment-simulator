// ════════════════════════════════════════════════════════════════════════════
//  RESOURCES
//  A single money pool means every decision is the same decision. Four pooled
//  resources force real trade-offs: seed and water are consumed by biological
//  treatments, labour by earthworks, and funds by everything. Ripping a whole
//  site is cheap in seed but expensive in labour; planting it is the reverse.
// ════════════════════════════════════════════════════════════════════════════
export const RESOURCES = {
  funds:  { label: 'Budget', short: 'B', regen: 0 },
  water:  { label: 'Water',  short: 'W', regen: 26 },
  seed:   { label: 'Seed',   short: 'S', regen: 20 },
  labour: { label: 'Labour', short: 'L', regen: 34 },
};
export const RESOURCE_KEYS = ['funds', 'water', 'seed', 'labour'];

// Scale a per-hectare cost to the treated area
export function scaleCost(tool, hectares) {
  const base = TREATMENTS[tool]?.cost || {};
  const ha = Math.max(hectares, 0.15);
  const out = {};
  for (const k of RESOURCE_KEYS) out[k] = Math.round((base[k] || 0) * ha);
  return out;
}

export function canAfford(cost, pools) {
  return RESOURCE_KEYS.every(k => (cost[k] || 0) <= (pools[k] || 0));
}

export function shortfall(cost, pools) {
  return RESOURCE_KEYS.filter(k => (cost[k] || 0) > (pools[k] || 0))
    .map(k => RESOURCES[k].label);
}

// ════════════════════════════════════════════════════════════════════════════
//  TREATMENTS
//  Each one states its hard rule in one line — the actual mechanic, not an
//  adjective. "Wasted on sealed ground" tells you nothing about WHY; "Refuses
//  on crust above roughly 60%" tells you exactly what to check before you pay
//  for it. `sub` is a one-glance category tag, `rule` is that hard mechanic,
//  `desc` is the outcome you're buying.
// ════════════════════════════════════════════════════════════════════════════
export const TREATMENTS = {
  seed:  { name: 'Broadcast seed', sub: 'Grass & shrub seed mix', cost: { funds: 45,  seed: 8,  water: 0,  labour: 2 },
           rule: 'Needs open ground: refuses where crust is sealed.',
           desc: 'Fills the seed bank. Germinates only once the rains come.' },
  plant: { name: 'Tree planting', sub: 'Nursery stock, species by site', cost: { funds: 195, seed: 12, water: 6,  labour: 5 },
           rule: 'Refuses on ground too dry to keep a seedling alive — no exceptions for species chosen by hand.',
           desc: 'Puts a live seedling in the ground now. Years to visible canopy.' },
  bund:  { name: 'Stone bund', sub: 'Contour earthwork', cost: { funds: 130, seed: 0,  water: 0,  labour: 9 },
           rule: 'Needs real slope: does almost nothing on level ground.',
           desc: 'Ponds runoff on the contour and forces it to infiltrate instead of running off.' },
  rip:   { name: 'Rip the crust', sub: 'Mechanical crust-break', cost: { funds: 90,  seed: 0,  water: 0,  labour: 7 },
           rule: 'The only treatment that can pull a Sealed site back into recovery.',
           desc: 'Cuts sealing by three quarters. Opens a window of a few seasons before it can reseal.' },
  fence: { name: 'Exclosure', sub: 'Livestock barrier', cost: { funds: 75,  seed: 0,  water: 0,  labour: 4 },
           rule: 'Does not remove grazing pressure — it moves it onto unfenced ground nearby.',
           desc: 'Stock cannot enter. Costs social consent the longer it stands.' },
  burn:  { name: 'Prescribed burn', sub: 'Controlled ignition', cost: { funds: 25,  seed: 0,  water: 0,  labour: 3 },
           rule: 'Runs on the same fuel/wind/slope physics as a wildfire — it can escape your perimeter.',
           desc: 'Clears cured fuel and resets the herb layer. Kills fire-sensitive seedlings in its path.' },
  pond:  { name: 'Retention pond', sub: 'Excavated basin', cost: { funds: 260, seed: 0,  water: 0,  labour: 12 },
           rule: 'Starts completely empty — it only fills once rain actually falls on it.',
           desc: 'Holds storm flow into the dry season once it has filled.' },
  propagule: { name: 'Propagule planting', sub: 'Mangrove seedling', cost: { funds: 120, seed: 14, water: 0,  labour: 6 },
           rule: 'Refuses outside the salinity and tidal band the chosen species can tolerate.',
           desc: 'Pushes live mangrove propagules into the mud at the right tidal height.' },
  clear: { name: 'Clear invasive', sub: 'Nypa / fern removal', cost: { funds: 150, seed: 0,  water: 0,  labour: 10 },
           rule: 'Leaves bare, open ground behind it — reseed quickly or the invader retakes it.',
           desc: 'Cuts standing invasive cover and knocks back its seed bank on the spot.' },
  weed:  { name: 'Weed the gap', sub: 'Siam weed / elephant grass', cost: { funds: 110, seed: 0,  water: 0,  labour: 8 },
           rule: 'Buys light for seedlings, not survival — plant into the gap while it lasts.',
           desc: 'Slashes fast-growing weed cover so canopy species can actually establish.' },
  channel: { name: 'Reopen creek', sub: 'Blocked channel dredge', cost: { funds: 300, seed: 0,  water: 0,  labour: 14 },
           rule: 'Recomputes the whole drainage network — effects can show up upstream too.',
           desc: 'Lets the tide reach ground it has been cut off from.' },
  firebreak: { name: 'Cut firebreak', sub: 'Fuel-strip line', cost: { funds: 85,  seed: 0,  water: 0,  labour: 6 },
           rule: 'A line has no width to speak of — it stops a front, not a whole fire.',
           desc: 'Strips fuel to bare ground along the line. Fire arriving here loses its momentum.' },
};

export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.z - q.x * p.z;
  }
  return Math.abs(a) / 2;
}

export function pointInPolygon(px, pz, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.z > pz) !== (b.z > pz) &&
        px < (b.x - a.x) * (pz - a.z) / (b.z - a.z) + a.x) hit = !hit;
  }
  return hit;
}

// Applies a treatment to every cell inside the perimeter. Physical treatments
// change the terrain itself; the hydrology then reacts on its own.
// Samples the state of every cell inside a perimeter. Taken before and after a
// treatment, the difference is what the treatment actually did — which is the
// only honest way to tell the player, and it caught `burn` doing nothing at all.
function sampleZone(idx, F, eco) {
  const P = eco.plants;
  const m = arr => idx.reduce((a, i) => a + arr[i], 0) / Math.max(1, idx.length);
  let seed = 0;
  for (const s of P.species) seed += m(P.seed.get(s.id) ?? new Float32Array(F.h.length));
  return {
    crust: m(P.crust), cover: m(P.total), h: m(F.h), soil: m(F.soil),
    fenced: m(F.fenced), fuel: m(eco.fire.fuel), seed: seed / Math.max(1, P.species.length),
    trees: P.trees.length,
    // an ignition changes nothing else until the fire steps, so count the
    // cells alight or the treatment reads as having done nothing
    alight: idx.reduce((a, i) => a + (eco.fire.burning[i] > 0 ? 1 : 0), 0),
  };
}

export function applyTreatment(tool, pts, F, eco, species, chosenId = null) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const c0 = Math.floor(F.colAt(minX)), c1 = Math.ceil(F.colAt(maxX));
  const r0 = Math.floor(F.rowAt(minZ)), r1 = Math.ceil(F.rowAt(maxZ));
  let cells = 0, planted = 0, reshaped = false, refused = 0, excavated = 0;

  // collect the cells first, so the zone can be measured before anything changes
  const zoneCells = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (c < 0 || r < 0 || c >= F.N || r >= F.N) continue;
    if (pointInPolygon(F.worldX(c), F.worldZ(r), pts)) zoneCells.push(F.idx(c, r));
  }
  const before = sampleZone(zoneCells, F, eco);

  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (c < 0 || r < 0 || c >= F.N || r >= F.N) continue;
    const x = F.worldX(c), z = F.worldZ(r);
    if (!pointInPolygon(x, z, pts)) continue;
    const i = F.idx(c, r);
    cells++;

    if (tool === 'seed') {
      if (chosenId) {
        eco.plants.sow(i, chosenId, 1);
      } else {
        // sow both strategies and let the site decide which one takes
        for (const s of species) {
          if (s.form === 'grass') eco.plants.sow(i, s.id, s.lifespan <= 1 ? 0.9 : 0.55);
        }
      }
    } else if (tool === 'clear' || tool === 'weed') {
      for (const s of species) {
        if (!s.invasive && tool === 'clear') continue;
        if (tool === 'weed' && !(s.invasive || s.rgr > 4)) continue;
        const cv = eco.plants.cover.get(s.id);
        if (!cv) continue;
        cv[i] *= 0.08;
        eco.plants.seed.get(s.id)[i] *= 0.4;
      }
    } else if (tool === 'firebreak') {
      eco.fire.fuel[i] = 0;
      eco.fire.litter[i] = 0;
      for (const s of species) {
        const cv = eco.plants.cover.get(s.id);
        if (cv) cv[i] *= 0.25;
      }
    } else if (tool === 'channel') {
      F.h[i] -= 2.6;
      reshaped = true;
    } else if (tool === 'propagule') {
      // Same minimum bar as 'plant': mangrove propagules pushed into ground
      // outside their tidal/salinity band do not take, and should say so.
      const MIN_PLANTABLE = 0.12;
      if (Math.random() < 0.55 && eco.plants.trees.length < eco.plants.maxTrees) {
        let best = chosenId ? species.find(s => s.id === chosenId) : null;
        let bestScore = best ? eco.plants.suitability(best, i, F, F.shade[i]) : -1;
        if (!chosenId) {
          for (const s of species) {
            if (s.form !== 'tree') continue;
            const sc = eco.plants.suitability(s, i, F, F.shade[i]);
            if (sc > bestScore) { bestScore = sc; best = s; }
          }
        }
        if (best && bestScore >= MIN_PLANTABLE) {
          eco.plants.plantTree(best, x + (Math.random() - 0.5) * F.CELL,
                               z + (Math.random() - 0.5) * F.CELL, 0.03);
          planted++;
        } else {
          refused++;
        }
      }
    } else if (tool === 'burn') {
      // one ignition per few cells; the spread model takes it from there.
      // ignite() refuses on ground with too little cured fuel to carry a front.
      if (Math.random() < 0.08) eco.fire.ignite(i);
    } else if (tool === 'rip') {
      eco.plants.ripSurface(i);
      F.soil[i] = Math.min(F.soil[i] + 0.02, 1.8);
    } else if (tool === 'fence') {
      F.fenced[i] = 1;
    } else if (tool === 'bund') {
      // ridges laid along the contour: dig slightly above, heap below
      // A bund is a metre-high stone ridge with a borrow trench above it. At
      // half that it was invisible from any useful camera height, and a player
      // could not tell the treatment had been applied at all.
      const band = ((F.h[i] / 2.6) % 1 + 1) % 1;
      if (band < 0.3) { F.h[i] += 1.05; F.soil[i] += 0.05; }
      else if (band < 0.44) { F.h[i] -= 0.55; }
      reshaped = true;
    } else if (tool === 'pond') {
      const dx = (x - (minX + maxX) / 2) / Math.max(1, (maxX - minX) / 2);
      const dz = (z - (minZ + maxZ) / 2) / Math.max(1, (maxZ - minZ) / 2);
      const bowl = Math.max(0, 1 - (dx * dx + dz * dz));
      F.h[i] -= bowl * 3.4;
      F.soil[i] = Math.min(F.soil[i] + bowl * 0.2, 1.6);
      excavated += bowl * 3.4 * F.CELL * F.CELL;   // m3 of basin volume dug
      reshaped = true;
    } else if (tool === 'plant') {
      // A minimum suitability is required before anything is actually put in
      // the ground. Below it, the site cannot support a seedling regardless of
      // species, and the treatment refuses rather than planting something
      // doomed to sit there dying with no visible outcome.
      const MIN_PLANTABLE = 0.12;
      if (F.soil[i] > 0.04 && Math.random() < 0.3 && eco.plants.trees.length < eco.plants.maxTrees) {
        let best = chosenId ? species.find(s => s.id === chosenId) : null;
        let bestScore = best ? eco.plants.suitability(best, i, F, F.shade[i]) : -1;
        if (!chosenId) {
          for (const s of species) {
            if (s.form !== 'tree') continue;
            const sc = eco.plants.suitability(s, i, F, F.shade[i]);
            if (sc > bestScore) { bestScore = sc; best = s; }
          }
        }
        if (best && bestScore >= MIN_PLANTABLE) {
          eco.plants.plantTree(best, x + (Math.random() - 0.5) * F.CELL,
                               z + (Math.random() - 0.5) * F.CELL, 0.045);
          planted++;
        } else {
          refused++;
        }
      }
    }
  }
  if (reshaped) F.computeFlow();
  eco.plants.recomputeTotals();

  const after = sampleZone(zoneCells, F, eco);
  const pct = v => `${Math.round(v * 100)}%`;
  const changes = [];
  if (Math.abs(after.crust - before.crust) > 0.02)
    changes.push(`crust ${pct(before.crust)} → ${pct(after.crust)}`);
  if (after.seed - before.seed > 0.02)
    changes.push(`seed bank ${pct(before.seed)} → ${pct(after.seed)}`);
  if (after.fenced - before.fenced > 0.02)
    changes.push(`${pct(after.fenced)} of the block enclosed`);
  if (Math.abs(after.h - before.h) > 0.03)
    changes.push(`ground ${(after.h - before.h > 0 ? '+' : '')}${(after.h - before.h).toFixed(2)} m`);
  if (before.cover - after.cover > 0.02)
    changes.push(`cover ${pct(before.cover)} → ${pct(after.cover)}`);
  if (before.fuel - after.fuel > 0.02)
    changes.push(`fuel ${pct(before.fuel)} → ${pct(after.fuel)}`);
  if (after.trees !== before.trees)
    changes.push(`${after.trees - before.trees} seedlings in the ground`);
  if (refused > 0)
    changes.push(`<span style="color:var(--rust)">${refused} site${refused === 1 ? '' : 's'} too dry — refused, not wasted</span>`);
  if (excavated > 5)
    changes.push(`~${Math.round(excavated)} m³ basin dug — starts <b>empty</b>, fills at the next storm`);
  if (after.alight > before.alight)
    changes.push(`${after.alight - before.alight} ignition points set`);

  return {
    cells, planted, reshaped, changes, refused, excavated,
    hectares: cells * F.CELL * F.CELL / 10000,
    nothingHappened: changes.length === 0,
  };
}


// ════════════════════════════════════════════════════════════════════════════
//  PROGNOSIS
//  Reads the ground inside a perimeter and says what the treatment will
//  actually do there. Restoration fails quietly and slowly, which is honest
//  but unreadable, so the site conditions are put in front of the decision
//  rather than left to be inferred from a decade of nothing happening.
// ════════════════════════════════════════════════════════════════════════════

export function zoneStats(pts, F, eco) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  let n = 0, crust = 0, moist = 0, cover = 0, salt = 0, slope = 0, fenced = 0, fuel = 0;
  for (let r = Math.floor(F.rowAt(minZ)); r <= Math.ceil(F.rowAt(maxZ)); r++)
    for (let c = Math.floor(F.colAt(minX)); c <= Math.ceil(F.colAt(maxX)); c++) {
      if (c < 0 || r < 0 || c >= F.N || r >= F.N) continue;
      const x = F.worldX(c), z = F.worldZ(r);
      if (!pointInPolygon(x, z, pts)) continue;
      const i = F.idx(c, r);
      crust += eco.plants.crust[i]; moist += F.moist[i];
      cover += eco.plants.total[i]; salt += F.salt ? F.salt[i] : 0;
      slope += F.slope[i]; fenced += F.fenced[i];
      fuel += eco.fire.fuel[i];
      n++;
    }
  if (!n) return null;
  return { n, crust: crust / n, moist: moist / n, cover: cover / n,
           salt: salt / n, slope: slope / n, fenced: fenced / n, fuel: fuel / n };
}

export function prognosis(tool, s, eco) {
  if (!s) return null;
  const pct = v => Math.round(v * 100) + '%';
  if (tool === 'seed') {
    if (s.crust > 0.55) return { level: 'bad', text: `Surface is sealed (${pct(s.crust)} crust). Seed will not germinate here until it is ripped.` };
    if (s.fenced < 0.5) return { level: 'warn', text: 'Unfenced: seedlings will be grazed off in their first season.' };
    return { level: 'ok', text: `Sowable ground. Germination waits on the rains.` };
  }
  if (tool === 'plant' || tool === 'propagule') {
    if (s.moist < 0.12) return { level: 'bad', text: `Rooting zone at ${pct(s.moist)}. Too dry for any species — planting here will be REFUSED, not wasted.` };
    if (s.crust > 0.6) return { level: 'warn', text: 'Sealed surface: little of the rain reaches the roots. Rip first.' };
    return { level: 'ok', text: 'Plantable now. Expect years, not seasons, before there is visible canopy.' };
  }
  if (tool === 'rip') {
    if (s.crust < 0.25) return { level: 'warn', text: `Only ${pct(s.crust)} crust here. Money better spent elsewhere.` };
    return { level: 'ok', text: `Breaks ${pct(s.crust)} sealing and opens a window of a few seasons.` };
  }
  if (tool === 'bund') {
    if (s.slope < 0.03) return { level: 'warn', text: 'Nearly level ground: little runoff for bunds to catch.' };
    return { level: 'ok', text: 'Will pond runoff on the contour and force it to infiltrate.' };
  }
  if (tool === 'fence') {
    if (s.cover < 0.03) return { level: 'warn', text: 'Nothing here to protect yet. Fence after seeding, not before.' };
    return { level: 'ok', text: 'Removes grazing, and displaces it onto ground you have not fenced.' };
  }
  if (tool === 'burn') {
    if ((s.fuel ?? 0) < 0.12)
      return { level: 'warn',
               text: `Only ${Math.round((s.fuel ?? 0) * 100)}% cured fuel here. There is nothing to burn ` +
                     `until grass has grown and the dry season has cured it.` };
    if (s.moist > 0.5) return { level: 'warn', text: 'Fuel is too wet to carry a fire.' };
    return { level: 'bad', text: 'It will obey wind and slope, not your perimeter.' };
  }
  if (tool === 'clear' || tool === 'weed') {
    if (s.cover < 0.05) return { level: 'warn', text: 'Little standing vegetation to clear.' };
    return { level: 'ok', text: 'Opens the ground. Reseed quickly or the invader takes it back.' };
  }
  if (tool === 'pond' || tool === 'channel') {
    if (s.slope > 0.12) return { level: 'warn', text: 'Steep ground: a basin here will silt up quickly.' };
    return { level: 'ok', text: 'Digs a basin. It starts EMPTY — fills only once it rains, then drains ' +
             'over weeks by seepage and evaporation. Nothing appears until the next storm.' };
  }
  return null;
}
