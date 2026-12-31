import { clamp } from './util.js';

// ════════════════════════════════════════════════════════════════════════════
//  FIRE
//  Spread is computed from the same fields everything else uses: cured fuel,
//  fuel moisture, slope and wind. Nothing is scripted — a prescribed burn and
//  a lightning strike run through identical physics, which is why a burn you
//  light yourself can get away from you.
//
//  This is also where the fire-response trait finally earns its place:
//  resprouters come back from rootstock, seeders die but leave a stimulated
//  seed bank, and fire-killed species simply go.
// ════════════════════════════════════════════════════════════════════════════

export class Fire {
  constructor(fields, plants) {
    this.F = fields;
    this.P = plants;
    const n = fields.N * fields.N;
    this.burning = new Float32Array(n);   // residence time remaining 0..1
    this.burned  = new Float32Array(n);   // years since burnt, for the scar
    this.fuel    = new Float32Array(n);   // cured fuel load 0..1
    this.litter  = new Float32Array(n);
    this.active = 0;
    this.windDir = 0.6;
    this.windSpeed = 0.5;
    this.season = 0;
    this.ignitionsThisYear = 0;
    // A paid fire watch for the year: patrols put out most starts before
    // they spread, and keep people from burning in the driest weeks. Set by
    // a decision at the start of a year and cleared at its end.
    this.watch = 0;
  }

  // Cured fuel: standing dead grass carries fire, green growth does not.
  updateFuel(yearFrac, ctx) {
    const F = this.F, P = this.P;
    const curing = ctx.isDry ? 1 : ctx.isWet ? 0.15 : 0.5;
    for (let i = 0; i < this.fuel.length; i++) {
      this.litter[i] = clamp(this.litter[i] + P.total[i] * 0.35 * yearFrac - this.litter[i] * 0.22 * yearFrac, 0, 1);
      const standing = P.total[i] * curing;
      this.fuel[i] = clamp(standing * 0.7 + this.litter[i] * 0.6, 0, 1);
      if (this.burned[i] > 0) this.burned[i] = Math.max(0, this.burned[i] - yearFrac);
    }
  }

  ignite(i) {
    if (this.fuel[i] < 0.12) return false;
    this.burning[i] = 1;
    return true;
  }

  igniteAt(x, z) {
    const F = this.F;
    return this.ignite(F.idx(Math.round(F.colAt(x)), Math.round(F.rowAt(z))));
  }

  step(dt, yearFrac, ctx, drought) {
    const F = this.F, P = this.P, N = F.N;
    this.ctx = ctx;
    this.updateFuel(yearFrac, ctx);
    // Nothing burns under snow or in frozen ground: a winter front goes out.
    if (ctx.frozen) {
      if (this.active) { this.burning.fill(0); this.active = 0; }
      return;
    }

    // wind wanders; harmattan blows hard and dry
    this.windDir += (this.F.random() - 0.5) * dt * 0.4;
    this.windSpeed = clamp(0.35 + (ctx.harmattan ? 0.5 : 0) + Math.sin(dt * 0.3) * 0.1, 0, 1);

    // lightning and cooking fires: a real ignition rate, not an event
    const risk = (ctx.isDry ? 1 : 0.12) * (0.4 + drought) * (1 - 0.6 * this.watch);
    if (this.F.random() < yearFrac * risk * 1.6) {
      const i = (this.F.random() * N * N) | 0;
      if (this.ignite(i)) this.ignitionsThisYear++;
    }

    const wx = Math.cos(this.windDir), wz = Math.sin(this.windDir);
    const next = [];
    let active = 0;

    for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) {
      const i = F.idx(c, r);
      if (this.burning[i] <= 0) continue;
      active++;

      // rate of spread into each neighbour
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const j = F.idx(c + dc, r + dr);
        if (this.burning[j] > 0 || this.burned[j] > 0.5 || this.fuel[j] < 0.1) continue;
        const dryness = clamp(1 - F.moist[j] * 1.5, 0, 1);
        if (dryness < 0.15) continue;
        const slopeUp = clamp((F.h[j] - F.h[i]) / F.CELL, -1, 1);
        const align = (dc * wx + dr * wz) / Math.hypot(dc, dr);
        const rate = this.fuel[j] * dryness *
                     (1 + Math.max(0, slopeUp) * 3.2) *          // fire runs uphill
                     (1 + Math.max(0, align) * this.windSpeed * 3.4);
        if (this.F.random() < rate * dt * 2.4) next.push(j);
      }

      this.burning[i] -= dt * (1.6 + this.fuel[i]);
      if (this.burning[i] <= 0) this.consume(i, yearFrac);
    }
    for (const j of next) this.burning[j] = 1;
    this.active = active;
  }

  // What the flame front leaves behind
  consume(i, yearFrac) {
    const F = this.F, P = this.P;
    const intensity = clamp(this.fuel[i], 0, 1);

    for (const s of P.herbs) {
      const cv = P.cover.get(s.id);
      const bank = P.seed.get(s.id);
      if (!cv[i]) continue;
      if (s.fire === 'resprout') {
        cv[i] *= 0.35;                              // top-killed, rootstock lives
      } else if (s.fire === 'seeder') {
        bank[i] = clamp(bank[i] + cv[i] * 1.4, 0, 1); // heat-cued germination
        cv[i] *= 0.05;
      } else {
        cv[i] *= 0.08;
      }
    }

    // trees: mortality falls with size, and the trait decides the outcome
    for (let k = P.trees.length - 1; k >= 0; k--) {
      const t = P.trees[k];
      if (F.idx(Math.round(F.colAt(t.x)), Math.round(F.rowAt(t.z))) !== i) continue;
      const survival = clamp(t.size * 1.6 + (t.sp.fire === 'resprout' ? 0.5 : 0) - intensity * 0.8, 0, 1);
      if (this.F.random() > survival) {
        if (t.sp.fire === 'resprout') { t.size *= 0.4; t.vigour *= 0.6; }
        else P.trees.splice(k, 1);
      }
    }

    this.fuel[i] = 0;
    this.litter[i] = 0;
    this.burned[i] = 3.5;                            // scar persists a few years
    // ash: a brief nutrient pulse, and a surface briefly open before it seals
    P.nitrogen[i] = clamp(P.nitrogen[i] + intensity * 0.12, 0, 1);
    P.crust[i] = clamp(P.crust[i] + intensity * 0.18, 0, 1);
  }
}
