// ════════════════════════════════════════════════════════════════════════════
//  LAND-USE PRESSURE
//
//  The process that is breaking the site, running every year of play.
//
//  Without this the model answers the wrong question. Left alone, a Sahelian
//  field or an Icelandic ash desert WILL recover — that is what the ecology
//  says, and it is correct. Nobody is leaving them alone. The restoration
//  problem is to get recovery while the land is still feeding, fuelling and
//  employing the people on it, and that is what this class makes the player
//  confront.
//
//  Two levers reduce it, and they are the two real ones:
//
//    exclusion   a fence stops the pressure on the ground inside it, exactly,
//                and does nothing at all about the ground outside. The model
//                already displaces livestock around exclosures, so fencing a
//                third of the site concentrates everything on the other two
//                thirds and the player watches that happen.
//
//    agreement   consent scales. High consent means the people using the land
//                have accepted a different practice — later burns, rested
//                paddocks, cutting on rotation — and that reduces pressure
//                everywhere, including the ground you could never fence.
//
//  Neither alone finishes the job, which is the single most useful thing this
//  simulation has to teach.
// ════════════════════════════════════════════════════════════════════════════

import { SEC_PER_YEAR } from './ecology.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// resprouters come back from below ground; seeders lose the plant but not the
// population; fire-killed species simply die
export function fireTolerance(trait) {
  if (typeof trait === 'number') return trait;
  return trait === 'resprout' ? 0.9 : trait === 'seeder' ? 0.5 : trait === 'killed' ? 0.15 : 0.3;
}

// Relative emission level for a smelter, by calendar year. Linear between the
// points given, flat beyond them.
function interpYear(points, year) {
  if (!points?.length) return 1;
  if (year <= points[0][0]) return points[0][1];
  for (let k = 1; k < points.length; k++) {
    const [y1, v1] = points[k], [y0, v0] = points[k - 1];
    if (year <= y1) return v0 + (v1 - v0) * (year - y0) / (y1 - y0);
  }
  return points[points.length - 1][1];
}

export class Pressure {
  constructor(fields, plants, grazing, spec, rng = Math.random) {
    this.F = fields;
    this.P = plants;
    this.grazing = grazing;
    this.spec = spec;
    this.rng = rng;
    this.kinds = [spec.kind, spec.also].filter(Boolean);
    this.base = spec.intensity ?? 0.8;
    // The steepest ground this culture will work. On the Loess Plateau
    // people ploughed slopes no one else would, which is the whole story
    // of the place, so it is a per-site number and not a constant.
    this.maxSlope = spec.maxSlope ?? 0.26;

    // Where the frontier is working from, for the kinds that advance across
    // the site rather than acting everywhere at once. Clearing starts at an
    // edge and eats inward, because that is how clearing works.
    const S = fields.SIZE;
    const a = rng() * Math.PI * 2;
    this.frontX = Math.cos(a) * S * 0.46;
    this.frontZ = Math.sin(a) * S * 0.46;
    this.frontR = S * 0.10;

    this.agreement = 0;     // 0..1, what has been negotiated; decays
    this.relieved = 0;      // 0..1, how much of the pressure the player has lifted
    this.removedTrees = 0;  // running totals, for the year report
    this.clearedHa = 0;
    this.lastYear = -1;
  }

  // How hard the pressure is acting right now, everywhere. An agreement with
  // the people using the land is worth more than anything the player can
  // build, but it only ever reduces — it never reaches zero, because some of
  // this is subsistence and subsistence does not negotiate.
  intensityNow(consent) {
    // An agreement is something the player made, not the absence of a
    // grievance. People who have no quarrel with you have also changed
    // nothing about how they use the land, so pressure starts at full and
    // only comes off through negotiation — and stays off only while consent
    // holds, because an agreement nobody believes in is not kept.
    const kept = clamp(consent / 0.6, 0, 1);
    this.relieved = this.agreement * kept * 0.62;
    return this.base * (1 - this.relieved);
  }

  // Called by the game when the player negotiates. `credible` is low when
  // the range is visibly getting worse.
  negotiate(credible = 1) {
    const gain = (1 - this.agreement) * 0.45 * credible;
    this.agreement = clamp(this.agreement + gain, 0, 1);
    return gain;
  }

  // Fenced ground is out of reach; everything else is fair game. Returns a
  // 0..1 multiplier for this cell.
  exposure(i) {
    return this.F.fenced[i] > 0.5 ? 0 : 1;
  }

  step(dt, t, ctx) {
    const F = this.F, P = this.P, N = F.N, n = N * N;
    const yearFrac = dt / SEC_PER_YEAR;
    if (yearFrac <= 0) return;
    // agreements lapse: people move, seasons go badly, the benefit is slow
    this.agreement = Math.max(0, this.agreement - this.agreement * 0.07 * yearFrac);
    const I = this.intensityNow(ctx.consent ?? 1);
    if (I <= 0.001) return;
    const rng = this.rng;

    for (const kind of this.kinds) {
      // the `also` pressure is a secondary one and acts at two thirds
      const k = kind === this.spec.kind ? I : I * (this.spec.alsoScale ?? 0.66);
      switch (kind) {
        case 'grazing':    this.graze(k, yearFrac); break;
        case 'trampling':  this.trample(k, yearFrac); break;
        case 'cutting':    this.cut(k, yearFrac, 0.30, rng); break;
        case 'logging':    this.cut(k, yearFrac, 0.62, rng); break;
        case 'clearing':   this.clear(k, yearFrac, rng); break;
        case 'cropping':   this.till(k, yearFrac, false); break;
        case 'ploughing':  this.till(k, yearFrac, true); break;
        case 'drainage':   this.drain(k, yearFrac); break;
        case 'salting':    this.salt(k, yearFrac); break;
        case 'burning':    this.burn(k, yearFrac, ctx); break;
        case 'pest':       this.pest(k, yearFrac, ctx); break;
        case 'smelter':    this.smelter(k, yearFrac, ctx); break;
      }
    }
  }

  // ── defoliation ───────────────────────────────────────────────────────────
  // Extra mouths on top of the modelled herds. Takes cover in proportion to
  // what is there, so it cannot drive cover negative and it bites hardest
  // exactly when there is most to lose.
  graze(k, yf) {
    const F = this.F, P = this.P, n = F.N * F.N;
    const rate = k * 1.15 * yf;
    for (const [, cov] of P.cover) {
      for (let i = 0; i < n; i++) {
        if (!cov[i]) continue;
        if (this.F.fenced[i] > 0.5) continue;
        cov[i] = Math.max(0, cov[i] - cov[i] * rate);
      }
    }
    for (let i = 0; i < n; i++) {
      if (F.fenced[i] > 0.5) continue;
      F.grass[i] = Math.max(0, F.grass[i] - F.grass[i] * rate);
    }
    this.browse(k, yf, 0.26);
  }

  // Young woody plants are eaten before they are trees. This, not the loss of
  // the mature trees, is why a grazed landscape has no next generation: the
  // canopy you can see is the one that established before the stock arrived.
  browse(k, yf, maxSize) {
    const trees = this.P.trees, F = this.F;
    if (!trees.length) return;
    const p = Math.min(0.9, k * yf * 1.9);
    for (let j = trees.length - 1; j >= 0; j--) {
      const tr = trees[j];
      if (tr.size > maxSize || tr.protected) continue;
      const i = F.idx(Math.round(F.colAt(tr.x)), Math.round(F.rowAt(tr.z)));
      if (!this.exposure(i)) continue;
      // smaller seedlings are taken more readily than saplings
      if (this.rng() < p * (1 - tr.size / maxSize)) trees.splice(j, 1);
    }
  }

  // Hooves, not mouths: the surface seals and infiltration falls. This is why
  // a rested paddock recovers faster than the rainfall alone explains.
  trample(k, yf) {
    const F = this.F, P = this.P, n = F.N * F.N;
    const rate = k * 0.17 * yf;
    for (let i = 0; i < n; i++) {
      if (F.fenced[i] > 0.5) continue;
      // concentrated where stock already walk: low ground near water
      const near = clamp(F.acc[i] / 40, 0, 1);
      // trampling cannot seal past what the surface will take; beyond about
      // two thirds the ground is already pavement and more hooves add nothing
      const room = Math.max(0, 0.72 - P.crust[i]);
      P.crust[i] = clamp(P.crust[i] + rate * (0.35 + near) * room * 2, 0, 0.95);
    }
  }

  // ── woody removal ─────────────────────────────────────────────────────────
  // Fuelwood takes whatever is big enough to be worth carrying; commercial
  // logging takes only the large stems. Both take the biggest first, which is
  // why a cut-over stand has no seed source left.
  cut(k, yf, minSize, rng) {
    const trees = this.P.trees;
    if (!trees.length) return;
    // expected stems removed this step
    const want = k * yf * trees.length * 0.08;
    let take = Math.floor(want) + (rng() < want % 1 ? 1 : 0);
    if (take <= 0) return;
    const F = this.F;
    // Sort-free selection: sample a handful and take the largest reachable
    // one, which reproduces "the big ones go first" without sorting thousands
    // of stems every step. A sample that finds nothing cuttable costs one
    // attempt, not the rest of the year's cutting — getting that wrong made
    // logging almost a no-op in any stand with a lot of small stems.
    let attempts = take * 6;
    while (take > 0 && attempts-- > 0 && trees.length) {
      let best = -1, bestSize = minSize;
      for (let s = 0; s < 8; s++) {
        const j = Math.floor(rng() * trees.length);
        const tr = trees[j];
        const i = F.idx(Math.round(F.colAt(tr.x)), Math.round(F.rowAt(tr.z)));
        if (!this.exposure(i)) continue;
        // a protected stem is someone's; it is cut only rarely
        if (tr.protected && rng() < 0.9) continue;
        if (tr.size > bestSize) { bestSize = tr.size; best = j; }
      }
      if (best < 0) continue;
      trees.splice(best, 1);
      this.removedTrees++;
      take--;
    }
  }

  // ── the frontier ──────────────────────────────────────────────────────────
  // Clearing is not uniform: it is a line that moves. Each year it takes a
  // patch adjacent to what was taken last year, which is why the edge of a
  // fragment is where everything is lost and why fencing the frontier is
  // worth more than fencing the middle.
  clear(k, yf, rng) {
    const F = this.F, P = this.P, N = F.N;
    const adv = k * yf;
    if (rng() > adv * 2.2) return;
    const R = this.frontR;
    const c0 = Math.max(0, Math.floor(F.colAt(this.frontX - R)));
    const c1 = Math.min(N - 1, Math.ceil(F.colAt(this.frontX + R)));
    const r0 = Math.max(0, Math.floor(F.rowAt(this.frontZ - R)));
    const r1 = Math.min(N - 1, Math.ceil(F.rowAt(this.frontZ + R)));
    let hit = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = F.worldX(c), z = F.worldZ(r);
      if ((x - this.frontX) ** 2 + (z - this.frontZ) ** 2 > R * R) continue;
      const i = r * N + c;
      if (!this.exposure(i)) continue;
      for (const [, cov] of P.cover) cov[i] = 0;
      F.grass[i] = 0;
      P.crust[i] = clamp(P.crust[i] + 0.30, 0, 0.95);
      hit++;
    }
    // trees inside the patch go with it
    const trees = P.trees;
    for (let j = trees.length - 1; j >= 0; j--) {
      const tr = trees[j];
      if ((tr.x - this.frontX) ** 2 + (tr.z - this.frontZ) ** 2 > R * R) continue;
      const i = F.idx(Math.round(F.colAt(tr.x)), Math.round(F.rowAt(tr.z)));
      if (!this.exposure(i)) continue;
      trees.splice(j, 1); this.removedTrees++;
    }
    this.clearedHa += hit * F.CELL * F.CELL / 10000;
    // the front steps on, inward, by about its own width
    const toC = Math.atan2(-this.frontZ, -this.frontX);
    this.frontX += Math.cos(toC) * R * 0.55 * adv * 6;
    this.frontZ += Math.sin(toC) * R * 0.55 * adv * 6;
    const lim = F.SIZE * 0.47;
    this.frontX = clamp(this.frontX, -lim, lim);
    this.frontZ = clamp(this.frontZ, -lim, lim);
  }

  // ── tillage ───────────────────────────────────────────────────────────────
  // A tilled field cannot carry perennials: that is the definition of tillage,
  // not a side-effect. Clean tillage additionally leaves the surface bare
  // through the windiest months, which is the Dust Bowl in one line.
  till(k, yf, clean) {
    const F = this.F, P = this.P, n = F.N * F.N;
    const rate = k * yf;
    // the same test the plant model uses for 'perennial grass'
    const perennialIds = new Set(this.P.herbs
      .filter(s => s.lifespan > 1 && s.form === 'grass').map(s => s.id));
    for (const [id, cov] of P.cover) {
      // A tilled field is cleared of everything that is not the crop. The
      // perennials lose most, because a plant that invested years in a root
      // system loses all of it and an annual loses one season.
      const hit = perennialIds.has(id) ? 2.6 : 1.3;
      for (let i = 0; i < n; i++) {
        if (!cov[i] || F.fenced[i] > 0.5) continue;
        if (F.slope[i] > this.maxSlope) continue;
        cov[i] = Math.max(0, cov[i] - cov[i] * rate * hit);
      }
    }
    for (let i = 0; i < n; i++) {
      if (F.fenced[i] > 0.5 || F.slope[i] > this.maxSlope) continue;
      F.grass[i] = Math.max(0, F.grass[i] - F.grass[i] * rate * 1.3);
    }
    // Every tree seedling on workable ground is hoed out with the weeds. A
    // field is not treeless because trees will not grow there.
    this.tillSeedlings(k, yf);
    if (!clean) return;
    for (let i = 0; i < n; i++) {
      if (F.fenced[i] > 0.5 || F.slope[i] > this.maxSlope) continue;
      F.grass[i] = Math.max(0, F.grass[i] - F.grass[i] * rate * 1.6);
      // bare worked soil blows: this is a loss of depth, not of cover
      F.soil[i] = Math.max(0, F.soil[i] - rate * 0.009);
      P.crust[i] = clamp(P.crust[i] + rate * 0.22, 0, 0.9);
    }
  }

  tillSeedlings(k, yf) {
    const trees = this.P.trees, F = this.F;
    const p = Math.min(0.95, k * yf * 3.0);
    for (let j = trees.length - 1; j >= 0; j--) {
      const tr = trees[j];
      if (tr.size > 0.34 || tr.protected) continue;  // too big to hoe, or kept
      const i = F.idx(Math.round(F.colAt(tr.x)), Math.round(F.rowAt(tr.z)));
      if (!this.exposure(i) || F.slope[i] > this.maxSlope) continue;
      if (this.rng() < p) trees.splice(j, 1);
    }
  }

  // ── water removed ─────────────────────────────────────────────────────────
  drain(k, yf) {
    const F = this.F, n = F.N * F.N;
    const rate = k * yf;
    for (let i = 0; i < n; i++) {
      if (F.fenced[i] > 0.5) continue;
      // a blocked ditch no longer drains the ground behind it
      if (F.rewet && F.rewet[i] > 0.5) continue;
      F.water[i] = Math.max(0, F.water[i] - F.water[i] * rate * 2.2);
      F.moist[i] = Math.max(0, F.moist[i] - F.moist[i] * rate * 0.85);
      if (F.subsoil) F.subsoil[i] = Math.max(0, F.subsoil[i] - F.subsoil[i] * rate * 0.6);
      // Drained organic soil oxidises away: the ground itself subsides, at
      // two to five centimetres a year on tropical peat, every year, whether
      // or not anything is growing on top of it.
      F.soil[i] = Math.max(0, F.soil[i] - rate * 0.035);
      // and the surface it leaves is dry enough to carry fire
      F.wetness[i] = Math.max(0, F.wetness[i] - F.wetness[i] * rate * 1.5);
    }
    this.drained = true;
  }

  // ── salt brought up ───────────────────────────────────────────────────────
  salt(k, yf) {
    const F = this.F, n = F.N * F.N;
    if (!F.salt) return;
    const rate = k * yf;
    // salt arrives where water collects and cannot leave: the low ground
    let maxAcc = 1;
    for (let i = 0; i < n; i++) if (F.acc[i] > maxAcc) maxAcc = F.acc[i];
    for (let i = 0; i < n; i++) {
      if (F.fenced[i] > 0.5) continue;
      const low = Math.log(1 + F.acc[i]) / Math.log(1 + maxAcc);
      F.salt[i] = clamp(F.salt[i] + rate * (0.06 + low * 0.55), 0, 1);
    }
  }

  // ── fire set on purpose ───────────────────────────────────────────────────
  // Not the model's own lightning fire — a deliberate dry-season burn, in the
  // same months every year, which is what stops woody regeneration dead.
  burn(k, yf, ctx) {
    if (!ctx.fire || !(ctx.isDry || ctx.driest)) return;
    const year = Math.floor(ctx.t / SEC_PER_YEAR);
    if (year === this.lastYear) return;
    if (this.rng() > k * 0.75) return;
    this.lastYear = year;
    const F = this.F;
    // A deliberate burn is lit along a line, not at a point, and on drained
    // peat it is lit in many places at once. One ignition in a damp landscape
    // goes out, which made annual burning look harmless.
    const lights = Math.max(1, Math.round(k * (this.drained ? 14 : 6)));
    let lit = 0;
    for (let tries = 0; tries < 300 && lit < lights; tries++) {
      const c = Math.floor(this.rng() * F.N), r = Math.floor(this.rng() * F.N);
      const i = r * F.N + c;
      if (F.fenced[i] > 0.5) continue;
      if (ctx.fire.fuel[i] < 0.12) continue;
      if (typeof ctx.fire.ignite === 'function') { if (ctx.fire.ignite(i)) lit++; }
      else { ctx.fire.burning[i] = 1; lit++; }
    }
    this.ignitions = lit;
    this.scorch(k);
  }

  // The burn itself. The model's own fire needs cured fuel to spread, and in
  // a wet landscape a lit line often goes out — but a pasture burn or a peat
  // fire is tended until it has done its work. So the deliberate burn also
  // takes its patches directly: ground cover goes except what resprouts from
  // rhizomes, and woody plants die in proportion to how little bark they have.
  scorch(k) {
    const F = this.F, P = this.P, N = F.N, rng = this.rng;
    // The species table states fire response as a word; this needs a number.
    // Reading the word as a number made every species "0.5" and every tree
    // equally likely to die, whatever its bark.
    const fireOf = new Map(P.species.map(sp => [sp.id, fireTolerance(sp.fire)]));
    const patches = Math.max(1, Math.round(k * (this.drained ? 12 : 3)));
    const R = F.SIZE * (this.drained ? 0.085 : 0.07);
    for (let pch = 0; pch < patches; pch++) {
      const cx = (rng() - 0.5) * F.SIZE * 0.9, cz = (rng() - 0.5) * F.SIZE * 0.9;
      const c0 = Math.max(0, Math.floor(F.colAt(cx - R))), c1 = Math.min(N - 1, Math.ceil(F.colAt(cx + R)));
      const r0 = Math.max(0, Math.floor(F.rowAt(cz - R))), r1 = Math.min(N - 1, Math.ceil(F.rowAt(cz + R)));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if ((F.worldX(c) - cx) ** 2 + (F.worldZ(r) - cz) ** 2 > R * R) continue;
        const i = r * N + c;
        if (!this.exposure(i) || F.water[i] > 0.05) continue;
        for (const [id, cov] of P.cover) {
          if (cov[i]) cov[i] *= (fireOf.get(id) ?? 0.5) > 0.8 ? 0.6 : 0.12;
        }
        F.grass[i] *= 0.3;
      }
      const trees = P.trees;
      for (let j = trees.length - 1; j >= 0; j--) {
        const tr = trees[j];
        if ((tr.x - cx) ** 2 + (tr.z - cz) ** 2 > R * R) continue;
        const i = F.idx(Math.round(F.colAt(tr.x)), Math.round(F.rowAt(tr.z)));
        if (!this.exposure(i)) continue;
        const tol = fireTolerance(tr.sp?.fire);
        const die = clamp(0.92 - tol * 0.7 - (tol > 0.35 ? tr.size * 0.4 : 0), 0.05, 0.95);
        if (rng() < die) { trees.splice(j, 1); this.removedTrees++; }
      }
    }
  }

  // ── an insect outbreak ────────────────────────────────────────────────────
  // Not land use but a population, with its own growth rate set by how many
  // generations the summer allows. That is where climate enters: a box tree
  // moth that manages four generations a year in Sochi's mild seasons, or a
  // Siberian silk moth whose two-year life cycle closes in one after a run
  // of warm summers, is a different animal from the same species held to its
  // old cycle. Treated ground (F.guard) is sprayed with a biological agent
  // and is spared defoliation while the treatment lasts.
  pest(k, yf, ctx) {
    const sp = this.spec.pest, C = ctx.climate, F = this.F, P = this.P;
    if (!sp || !C) return;
    const cal = C.calendarYear(ctx.runYear ?? 0);
    if (this.hostIds === undefined) {
      this.hostIds = new Set(P.species.filter(s => s.pestHost).map(s => s.id));
      this.host0 = Math.max(1, P.trees.filter(t => this.hostIds.has(t.sp.id)).length);
      this.pestM = 0; this.pestE = 0;
    }
    if (sp.arrival && cal < sp.arrival) { this.pestM = 0; return; }
    if (this.pestM <= 0) this.pestM = sp.start?.[ctx.scenario] ?? sp.seed ?? 0.03;
    // treated ground recovers its exposure over a couple of seasons
    if (F.guard) for (let i = 0; i < F.guard.length; i++)
      if (F.guard[i] > 0) F.guard[i] = Math.max(0, F.guard[i] - yf * 0.45);

    // generations a summer allows, from degree-days above the insect's base
    // (last year's measured sum once there is one, the normal before that)
    const gdd = C.last.gdd10 != null && sp.base === 10 ? C.last.gdd10
      : C.last.gdd5 != null && sp.base === 5 ? C.last.gdd5
      : C.normalGDD(sp.base, ctx.runYear ?? 0);
    const gens = sp.ddPerGen ? gdd / sp.ddPerGen
      : clamp(0.5 + 0.5 * (gdd - sp.g0) / sp.g1, sp.minGens ?? 0.5, sp.maxGens ?? 1);
    this.generations = gens;
    const T = ctx.T ?? 15;
    if (T < sp.base) {                       // overwintering larvae: no feeding
      this.pestM *= 1 - (sp.winterKill ?? 0.08) * yf;
      return;
    }
    let hosts = 0;
    for (const t of P.trees) if (this.hostIds.has(t.sp.id)) hosts++;
    const hostFrac = clamp(hosts / this.host0, 0, 1.5);
    // natural enemies build up behind an outbreak and bring it down; an
    // introduced pest arrives without them
    this.pestE += (this.pestM - this.pestE) * (sp.enemyLag ?? 0.5) * yf;
    const active = Math.max(0.2, C.normalGrowingDays(ctx.runYear ?? 0) / 365);
    const r = (gens * sp.growth + (sp.droughtBoost ?? 0) * (ctx.drought ?? 0)
               - sp.enemies - (sp.enemyStrength ?? 0) * this.pestE) / active;
    const M = this.pestM;
    this.pestM = clamp(M + M * r * Math.min(1, hostFrac) * (1 - M) * yf
      + (sp.immigration ?? 0) * (k / this.base) * yf, 0.002, 1);
    if (hosts === 0) this.pestM *= 1 - 2 * yf;

    // defoliation: repeated stripping kills the tree
    const hit = this.pestM * sp.defol * (k / this.base) * yf;
    for (let j = P.trees.length - 1; j >= 0; j--) {
      const tr = P.trees[j];
      if (!this.hostIds.has(tr.sp.id)) continue;
      const i = F.idx(Math.round(F.colAt(tr.x)), Math.round(F.rowAt(tr.z)));
      const g = F.guard ? F.guard[i] : 0;
      tr.vigour = Math.max(0, tr.vigour - hit * (1 - clamp(g, 0, 1) * 0.9));
      if (tr.vigour <= 0.002) { P.trees.splice(j, 1); this.killedByPest = (this.killedByPest || 0) + 1; }
    }
  }

  // ── a smelter upwind ──────────────────────────────────────────────────────
  // Sulphur dioxide scorches foliage now; nickel and copper accumulate in the
  // soil and stay. Emissions are an input by calendar year, so a run that
  // starts in the 1980s lives through the cuts that came later, and one that
  // starts today begins on soil that is still poisoned. Metal load is carried
  // in F.salt, and a species' saltTol is its metal tolerance on this site.
  smelter(k, yf, ctx) {
    const sm = this.spec.smelter, F = this.F, P = this.P, C = ctx.climate;
    if (!sm) return;
    const n = F.N * F.N;
    if (!this.dep) {
      this.dep = new Float32Array(n);
      const sx = sm.x * F.SIZE, sz = sm.z * F.SIZE, L = sm.range * F.SIZE;
      for (let r = 0; r < F.N; r++) for (let c = 0; c < F.N; c++) {
        const d = Math.hypot(F.worldX(c) - sx, F.worldZ(r) - sz);
        this.dep[r * F.N + c] = Math.exp(-d / L);
      }
      for (let i = 0; i < n; i++) F.salt[i] = Math.max(F.salt[i], this.dep[i] * (sm.initial ?? 0.85));
    }
    const cal = C ? C.calendarYear(ctx.runYear ?? 0) : 2025;
    const E = interpYear(sm.emissions, cal) * (k / this.base);
    this.emission = E;
    for (let i = 0; i < n; i++) {
      F.salt[i] = clamp(F.salt[i] + (E * this.dep[i] * 0.06 - F.salt[i] * 0.018) * yf, 0, 1);
    }
    // foliar injury, worst for the most sensitive species and in the plume
    for (let j = P.trees.length - 1; j >= 0; j--) {
      const tr = P.trees[j];
      const i = F.idx(Math.round(F.colAt(tr.x)), Math.round(F.rowAt(tr.z)));
      tr.vigour = Math.max(0, tr.vigour - E * this.dep[i] * (1 - (tr.sp.saltTol ?? 0.3)) * 0.9 * yf);
    }
    for (const s of P.herbs) {
      if ((s.saltTol ?? 0.3) > 0.35) continue;
      const cv = P.cover.get(s.id);
      for (let i = 0; i < n; i++) if (cv[i]) cv[i] = Math.max(0, cv[i] - cv[i] * E * this.dep[i] * 0.8 * yf);
    }
  }

  // What to tell the player at the turn of the year.
  yearReport() {
    const r = {
      label: this.spec.label,
      relieved: this.relieved,
      removedTrees: this.removedTrees,
      clearedHa: this.clearedHa,
    };
    this.removedTrees = 0; this.clearedHa = 0;
    return r;
  }
}
